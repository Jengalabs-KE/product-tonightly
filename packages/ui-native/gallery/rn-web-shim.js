// Browser preview only: react-native-web plus the native-only names react-native-svg imports but never calls on the web.
export * from "react-native-web";
export const TurboModuleRegistry = { get: () => null, getEnforcing: () => null };
