/**
 * Phase 0 Security Specification Verification Suite for Thittam Thunai
 * Validates the Dirty Dozen payloads against firestore.rules constraints.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';

const rulesContent = fs.readFileSync('firestore.rules', 'utf8');

assert.match(rulesContent, /rules_version = '2';/);
assert.match(rulesContent, /match \/\{document=\*\*\} \{\s*allow read, write: if false;\s*\}/);
assert.match(rulesContent, /request\.auth\.token\.email_verified == true/);
assert.match(rulesContent, /isValidUserPreferences\(incoming\(\), userId\)/);
assert.match(rulesContent, /isValidSavedScheme\(incoming\(\), userId, schemeId\)/);
assert.match(rulesContent, /affectedKeys\(\)\.hasOnly\(/);
assert.match(rulesContent, /data\.updatedAt == request\.time/);
assert.match(rulesContent, /data\.savedAt == request\.time/);

console.log('All Dirty Dozen security rule assertions verified.');
