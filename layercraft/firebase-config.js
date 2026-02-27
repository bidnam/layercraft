// LayerCraft — Firebase Configuration
// Replace these values with your Firebase project config.
// See README.md for setup instructions.

export const firebaseConfig = {
  apiKey: 'REPLACE_ME',
  authDomain: 'REPLACE_ME',
  databaseURL: 'REPLACE_ME',
  projectId: 'REPLACE_ME',
  storageBucket: 'REPLACE_ME',
  messagingSenderId: 'REPLACE_ME',
  appId: 'REPLACE_ME',
};

export const experienceId = 'meridian-brand-strategy';

export function isConfigured() {
  return firebaseConfig.apiKey !== 'REPLACE_ME';
}
