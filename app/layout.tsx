import "./globals.css";
export const metadata = {
  title: "知行 · 个人书房",
  description: "阅读、思考与实践",
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-CN">
      <body>{children}</body>
    </html>
  );
}
