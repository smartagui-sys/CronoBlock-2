#ifndef UNICODE
#define UNICODE
#endif
#ifndef _UNICODE
#define _UNICODE
#endif

#include <winsock2.h>
#include <ws2tcpip.h>
#include <windows.h>
#include <shellapi.h>
#include <shlobj.h>

#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <string>

#include "dist_bundle.h"

#define IDI_APP_ICON 101
#define WM_TRAY_ICON (WM_APP + 1)
#define ID_TRAY_OPEN 1001
#define ID_TRAY_EXIT 1002

static volatile LONG g_running = 1;
static SOCKET g_listenSocket = INVALID_SOCKET;
static SOCKET g_listenSocket6 = INVALID_SOCKET;
static unsigned short g_port = 47832;
static HWND g_hwnd = NULL;
static UINT g_reopenMsg = 0;
static NOTIFYICONDATAW g_nid = {};

static const EmbeddedAsset* findAsset(const std::string& urlPath) {
    std::string target = urlPath;
    if (target.empty() || target == "/") {
        target = "/index.html";
    }
    for (size_t i = 0; i < EMBEDDED_ASSET_COUNT; ++i) {
        if (target == EMBEDDED_ASSETS[i].path) {
            return &EMBEDDED_ASSETS[i];
        }
    }
    // SPA fallback to index.html for client-side routes without extension
    if (target.find('.') == std::string::npos) {
        for (size_t i = 0; i < EMBEDDED_ASSET_COUNT; ++i) {
            if (std::strcmp(EMBEDDED_ASSETS[i].path, "/index.html") == 0) {
                return &EMBEDDED_ASSETS[i];
            }
        }
    }
    return nullptr;
}

static bool sendAll(SOCKET sock, const char* data, size_t len) {
    size_t sent = 0;
    while (sent < len) {
        int chunk = send(sock, data + sent, static_cast<int>(len - sent), 0);
        if (chunk <= 0) {
            return false;
        }
        sent += static_cast<size_t>(chunk);
    }
    return true;
}

static DWORD WINAPI handleClientThread(LPVOID lpParam) {
    SOCKET client = reinterpret_cast<SOCKET>(reinterpret_cast<uintptr_t>(lpParam));

    char buf[4096];
    int received = recv(client, buf, sizeof(buf) - 1, 0);
    if (received > 0) {
        buf[received] = '\0';

        // Parse request line: METHOD /path?query HTTP/1.x
        std::string reqLine(buf);
        size_t lineEnd = reqLine.find("\r\n");
        if (lineEnd != std::string::npos) {
            reqLine = reqLine.substr(0, lineEnd);
        }

        std::string method;
        std::string rawTarget = "/";
        size_t sp1 = reqLine.find(' ');
        if (sp1 != std::string::npos) {
            method = reqLine.substr(0, sp1);
            size_t sp2 = reqLine.find(' ', sp1 + 1);
            if (sp2 != std::string::npos) {
                rawTarget = reqLine.substr(sp1 + 1, sp2 - sp1 - 1);
            } else {
                rawTarget = reqLine.substr(sp1 + 1);
            }
        }

        size_t qPos = rawTarget.find('?');
        if (qPos != std::string::npos) {
            rawTarget = rawTarget.substr(0, qPos);
        }

        const EmbeddedAsset* asset = findAsset(rawTarget);
        if (asset) {
            char header[512];
            int headerLen = std::snprintf(
                header,
                sizeof(header),
                "HTTP/1.1 200 OK\r\n"
                "Content-Type: %s\r\n"
                "Content-Length: %zu\r\n"
                "Cache-Control: no-cache\r\n"
                "Connection: close\r\n\r\n",
                asset->mimeType,
                asset->size
            );
            if (headerLen > 0) {
                sendAll(client, header, static_cast<size_t>(headerLen));
                if (method != "HEAD" && asset->size > 0) {
                    sendAll(client, reinterpret_cast<const char*>(asset->data), asset->size);
                }
            }
        } else {
            const char* notFound =
                "HTTP/1.1 404 Not Found\r\n"
                "Content-Type: text/plain; charset=utf-8\r\n"
                "Content-Length: 9\r\n"
                "Connection: close\r\n\r\n"
                "Not Found";
            sendAll(client, notFound, std::strlen(notFound));
        }
    }

    shutdown(client, SD_BOTH);
    closesocket(client);
    return 0;
}

static DWORD WINAPI serverThreadProc(LPVOID lpParam) {
    SOCKET listenSock = reinterpret_cast<SOCKET>(reinterpret_cast<uintptr_t>(lpParam));
    while (InterlockedCompareExchange(&g_running, 1, 1) == 1) {
        sockaddr_storage clientAddr = {};
        int addrLen = sizeof(clientAddr);
        SOCKET client = accept(listenSock, reinterpret_cast<sockaddr*>(&clientAddr), &addrLen);
        if (client == INVALID_SOCKET) {
            if (InterlockedCompareExchange(&g_running, 1, 1) == 0) {
                break;
            }
            Sleep(10);
            continue;
        }
        HANDLE hThread = CreateThread(
            NULL,
            0,
            handleClientThread,
            reinterpret_cast<LPVOID>(static_cast<uintptr_t>(client)),
            0,
            NULL
        );
        if (hThread) {
            CloseHandle(hThread);
        } else {
            closesocket(client);
        }
    }
    return 0;
}

static bool fileExistsW(const std::wstring& path) {
    DWORD attrs = GetFileAttributesW(path.c_str());
    return attrs != INVALID_FILE_ATTRIBUTES && !(attrs & FILE_ATTRIBUTE_DIRECTORY);
}

static std::wstring getEnvVarW(const wchar_t* name) {
    DWORD len = GetEnvironmentVariableW(name, NULL, 0);
    if (len == 0) return L"";
    std::wstring buf(len, L'\0');
    GetEnvironmentVariableW(name, &buf[0], len);
    if (!buf.empty() && buf.back() == L'\0') {
        buf.pop_back();
    }
    return buf;
}

static std::wstring findChromiumAppBrowser() {
    std::wstring pf86 = getEnvVarW(L"ProgramFiles(x86)");
    std::wstring pf = getEnvVarW(L"ProgramFiles");
    std::wstring localApp = getEnvVarW(L"LOCALAPPDATA");

    const std::wstring candidates[] = {
        pf86 + L"\\Microsoft\\Edge\\Application\\msedge.exe",
        pf + L"\\Microsoft\\Edge\\Application\\msedge.exe",
        localApp + L"\\Microsoft\\Edge\\Application\\msedge.exe",
        pf + L"\\Google\\Chrome\\Application\\chrome.exe",
        pf86 + L"\\Google\\Chrome\\Application\\chrome.exe",
        localApp + L"\\Google\\Chrome\\Application\\chrome.exe",
        pf + L"\\BraveSoftware\\Brave-Browser\\Application\\brave.exe",
        localApp + L"\\BraveSoftware\\Brave-Browser\\Application\\brave.exe",
    };

    for (const auto& candidate : candidates) {
        if (candidate.size() > 12 && fileExistsW(candidate)) {
            return candidate;
        }
    }
    return L"";
}

static void launchAppWindow() {
    wchar_t urlBuf[128];
    std::swprintf(urlBuf, 128, L"http://localhost:%u/", static_cast<unsigned int>(g_port));
    std::wstring url(urlBuf);

    std::wstring browserPath = findChromiumAppBrowser();
    if (!browserPath.empty()) {
        std::wstring localApp = getEnvVarW(L"LOCALAPPDATA");
        std::wstring profileDir;
        if (!localApp.empty()) {
            std::wstring baseDir = localApp + L"\\CronoBlock";
            CreateDirectoryW(baseDir.c_str(), NULL);
            profileDir = baseDir + L"\\DesktopProfile";
            CreateDirectoryW(profileDir.c_str(), NULL);
        }

        std::wstring cmdLine = L"\"" + browserPath + L"\" --app=" + url +
                               L" --no-first-run --no-default-browser-check";
        if (!profileDir.empty()) {
            cmdLine += L" --user-data-dir=\"" + profileDir + L"\"";
        }

        STARTUPINFOW si = {};
        si.cb = sizeof(si);
        PROCESS_INFORMATION pi = {};
        std::wstring mutableCmd = cmdLine;
        if (CreateProcessW(
                browserPath.c_str(),
                &mutableCmd[0],
                NULL,
                NULL,
                FALSE,
                0,
                NULL,
                NULL,
                &si,
                &pi
            )) {
            CloseHandle(pi.hThread);
            CloseHandle(pi.hProcess);
            return;
        }
    }

    ShellExecuteW(NULL, L"open", url.c_str(), NULL, NULL, SW_SHOWNORMAL);
}

static void showTrayMenu(HWND hwnd) {
    HMENU hMenu = CreatePopupMenu();
    if (!hMenu) return;

    AppendMenuW(hMenu, MF_STRING, ID_TRAY_OPEN, L"Abrir CronoBlock");
    AppendMenuW(hMenu, MF_SEPARATOR, 0, NULL);
    AppendMenuW(hMenu, MF_STRING, ID_TRAY_EXIT, L"Salir de CronoBlock");

    POINT pt;
    GetCursorPos(&pt);
    SetForegroundWindow(hwnd);
    TrackPopupMenu(hMenu, TPM_BOTTOMALIGN | TPM_LEFTALIGN | TPM_RIGHTBUTTON, pt.x, pt.y, 0, hwnd, NULL);
    PostMessageW(hwnd, WM_NULL, 0, 0);
    DestroyMenu(hMenu);
}

static LRESULT CALLBACK windowProc(HWND hwnd, UINT msg, WPARAM wParam, LPARAM lParam) {
    if (msg == g_reopenMsg && g_reopenMsg != 0) {
        launchAppWindow();
        return 0;
    }

    switch (msg) {
        case WM_TRAY_ICON:
            if (lParam == WM_LBUTTONUP || lParam == WM_LBUTTONDBLCLK) {
                launchAppWindow();
            } else if (lParam == WM_RBUTTONUP || lParam == WM_CONTEXTMENU) {
                showTrayMenu(hwnd);
            }
            return 0;

        case WM_COMMAND:
            if (LOWORD(wParam) == ID_TRAY_OPEN) {
                launchAppWindow();
            } else if (LOWORD(wParam) == ID_TRAY_EXIT) {
                DestroyWindow(hwnd);
            }
            return 0;

        case WM_DESTROY:
            Shell_NotifyIconW(NIM_DELETE, &g_nid);
            InterlockedExchange(&g_running, 0);
            if (g_listenSocket != INVALID_SOCKET) {
                closesocket(g_listenSocket);
                g_listenSocket = INVALID_SOCKET;
            }
            if (g_listenSocket6 != INVALID_SOCKET) {
                closesocket(g_listenSocket6);
                g_listenSocket6 = INVALID_SOCKET;
            }
            PostQuitMessage(0);
            return 0;

        default:
            return DefWindowProcW(hwnd, msg, wParam, lParam);
    }
}

static bool startLocalHttpServer() {
    WSADATA wsaData;
    if (WSAStartup(MAKEWORD(2, 2), &wsaData) != 0) {
        return false;
    }

    g_listenSocket = socket(AF_INET, SOCK_STREAM, IPPROTO_TCP);
    if (g_listenSocket == INVALID_SOCKET) {
        WSACleanup();
        return false;
    }

    bool bound = false;
    for (unsigned short p = 47832; p <= 47842; ++p) {
        sockaddr_in addr = {};
        addr.sin_family = AF_INET;
        addr.sin_addr.s_addr = htonl(INADDR_LOOPBACK);
        addr.sin_port = htons(p);
        if (bind(g_listenSocket, reinterpret_cast<sockaddr*>(&addr), sizeof(addr)) == 0) {
            g_port = p;
            bound = true;
            break;
        }
    }

    if (!bound) {
        sockaddr_in addr = {};
        addr.sin_family = AF_INET;
        addr.sin_addr.s_addr = htonl(INADDR_LOOPBACK);
        addr.sin_port = 0;
        if (bind(g_listenSocket, reinterpret_cast<sockaddr*>(&addr), sizeof(addr)) == 0) {
            int len = sizeof(addr);
            if (getsockname(g_listenSocket, reinterpret_cast<sockaddr*>(&addr), &len) == 0) {
                g_port = ntohs(addr.sin_port);
                bound = true;
            }
        }
    }

    if (!bound || listen(g_listenSocket, SOMAXCONN) != 0) {
        closesocket(g_listenSocket);
        g_listenSocket = INVALID_SOCKET;
        WSACleanup();
        return false;
    }

    HANDLE hServerThread = CreateThread(
        NULL,
        0,
        serverThreadProc,
        reinterpret_cast<LPVOID>(static_cast<uintptr_t>(g_listenSocket)),
        0,
        NULL
    );
    if (hServerThread) {
        CloseHandle(hServerThread);
    }

    // Also listen on IPv6 ::1 so http://localhost resolves immediately on Windows
    g_listenSocket6 = socket(AF_INET6, SOCK_STREAM, IPPROTO_TCP);
    if (g_listenSocket6 != INVALID_SOCKET) {
        int v6Only = 1;
        setsockopt(g_listenSocket6, IPPROTO_IPV6, IPV6_V6ONLY, reinterpret_cast<const char*>(&v6Only), sizeof(v6Only));
        sockaddr_in6 addr6 = {};
        addr6.sin6_family = AF_INET6;
        const unsigned char loopback6[16] = {0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1};
        std::memcpy(&addr6.sin6_addr, loopback6, sizeof(loopback6));
        addr6.sin6_port = htons(g_port);
        if (bind(g_listenSocket6, reinterpret_cast<sockaddr*>(&addr6), sizeof(addr6)) == 0 &&
            listen(g_listenSocket6, SOMAXCONN) == 0) {
            HANDLE hServerThread6 = CreateThread(
                NULL,
                0,
                serverThreadProc,
                reinterpret_cast<LPVOID>(static_cast<uintptr_t>(g_listenSocket6)),
                0,
                NULL
            );
            if (hServerThread6) {
                CloseHandle(hServerThread6);
            }
        } else {
            closesocket(g_listenSocket6);
            g_listenSocket6 = INVALID_SOCKET;
        }
    }
    return true;
}

int WINAPI wWinMain(HINSTANCE hInstance, HINSTANCE, PWSTR, int) {
    g_reopenMsg = RegisterWindowMessageW(L"CronoBlockOpenExistingWindowMsg");

    HANDLE hMutex = CreateMutexW(NULL, TRUE, L"Local\\CronoBlockWinStandaloneMutex");
    if (GetLastError() == ERROR_ALREADY_EXISTS) {
        if (g_reopenMsg != 0) {
            HWND existing = FindWindowW(L"CronoBlockLauncherWndClass", NULL);
            if (existing) {
                PostMessageW(existing, g_reopenMsg, 0, 0);
            }
        }
        if (hMutex) CloseHandle(hMutex);
        return 0;
    }

    if (!startLocalHttpServer()) {
        MessageBoxW(
            NULL,
            L"No se pudo iniciar el servidor local de CronoBlock.",
            L"CronoBlock",
            MB_OK | MB_ICONERROR
        );
        if (hMutex) CloseHandle(hMutex);
        return 1;
    }

    WNDCLASSEXW wc = {};
    wc.cbSize = sizeof(wc);
    wc.lpfnWndProc = windowProc;
    wc.hInstance = hInstance;
    wc.hIcon = LoadIconW(hInstance, MAKEINTRESOURCEW(IDI_APP_ICON));
    wc.lpszClassName = L"CronoBlockLauncherWndClass";
    RegisterClassExW(&wc);

    g_hwnd = CreateWindowExW(
        0,
        L"CronoBlockLauncherWndClass",
        L"CronoBlock",
        WS_OVERLAPPEDWINDOW,
        CW_USEDEFAULT,
        CW_USEDEFAULT,
        300,
        200,
        NULL,
        NULL,
        hInstance,
        NULL
    );

    g_nid.cbSize = sizeof(g_nid);
    g_nid.hWnd = g_hwnd;
    g_nid.uID = 1;
    g_nid.uFlags = NIF_ICON | NIF_MESSAGE | NIF_TIP;
    g_nid.uCallbackMessage = WM_TRAY_ICON;
    g_nid.hIcon = LoadIconW(hInstance, MAKEINTRESOURCEW(IDI_APP_ICON));
    std::wcsncpy(g_nid.szTip, L"CronoBlock - Planificador Semanal", 127);
    Shell_NotifyIconW(NIM_ADD, &g_nid);

    launchAppWindow();

    MSG msg;
    while (GetMessageW(&msg, NULL, 0, 0) > 0) {
        TranslateMessage(&msg);
        DispatchMessageW(&msg);
    }

    WSACleanup();
    if (hMutex) CloseHandle(hMutex);
    return 0;
}
