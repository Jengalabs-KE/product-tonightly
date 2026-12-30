/** A font file, as the bundler hands it to expo-font. */
declare module "*.ttf" {
  const file: number;
  export default file;
}
