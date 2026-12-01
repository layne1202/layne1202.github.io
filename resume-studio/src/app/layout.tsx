import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Resume Studio · 多版本高定制个人简历引擎',
  description:
    '专为多公司、多岗位差异化投递打造的个人简历工作台：全局履历池与多版本解耦、24 套高保真排版模板、自适应证件照、独立自荐信、真实 A4 虚拟分页预览与无损 PDF/Word/HTML 导出。',
  robots: {
    index: false,
    follow: false,
    nocache: true,
    googleBot: {
      index: false,
      follow: false,
      noimageindex: true,
    },
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>): React.ReactElement {
  return (
    <html lang="zh-CN">
      <body className="antialiased selection:bg-blue-100 selection:text-blue-900">
        {children}
      </body>
    </html>
  );
}
