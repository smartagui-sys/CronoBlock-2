import firebaseRulesPlugin from '@firebase/eslint-plugin-security-rules';

export default [
  {
    ignores: [
      'dist/**/*',
      'dev-dist/**/*',
      'downloads/**/*',
      'android/**/*',
      'ios/**/*',
      'release-win/**/*',
      'electron/**/*',
    ],
  },
  firebaseRulesPlugin.configs['flat/recommended'],
];
