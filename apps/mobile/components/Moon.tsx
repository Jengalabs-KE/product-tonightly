import { View } from "react-native";
import { SvgXml } from "react-native-svg";

// The Tonightly mark (brand/logo/tonightly-mark.svg): a moon-bubble. Decorative here.
const MARK = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="182 170 660 660"><defs><linearGradient id="lig" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFC95C"/><stop offset="1" stop-color="#FF7A45"/></linearGradient><mask id="lik" maskUnits="userSpaceOnUse" x="0" y="0" width="1024" height="1024"><rect width="1024" height="1024" fill="#fff"/><circle cx="512" cy="360" r="300" fill="#000"/></mask></defs><circle cx="512" cy="500" r="300" fill="#7B5CF0" fill-opacity="0.3"/><path d="M247.1 640.8 A300 300 0 1 1 353.0 754.4 Q317.0 820.4 218.0 794.0 Q253.1 730.8 247.1 640.8Z" fill="url(#lig)" mask="url(#lik)"/></svg>`;

export function Moon({ size = 88 }: { size?: number }) {
  return (
    <View aria-hidden importantForAccessibility="no-hide-descendants">
      <SvgXml xml={MARK} width={size} height={size} />
    </View>
  );
}
