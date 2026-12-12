export { default } from "../page";
export const dynamicParams = false;
export function generateStaticParams() {
  return ["explore", "capture", "growth", "profile"].map((tab) => ({ tab }));
}
