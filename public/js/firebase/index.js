import * as configMod from './firebaseConfig.js';
import * as authMod from './firebaseAuth.js';
import * as firestoreMod from './firestore.js';
import * as userMod from './userService.js';
import * as studyMod from './studyService.js';
import * as trackerMod from './trackerService.js';

window.FirebaseTracker = {
  ...configMod,
  ...authMod,
  ...firestoreMod,
  ...userMod,
  ...studyMod,
  ...trackerMod
};

window.dispatchEvent(new CustomEvent('firebase-tracker-ready'));
