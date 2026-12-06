// Each test starts without a saved unfinished assessment (the assessment screen resumes one if present).
const mod = require('@react-native-async-storage/async-storage');
const AsyncStorage = mod.default ?? mod;

beforeEach(async () => {
  await AsyncStorage.removeItem('hersignal.assessment_draft');
});
