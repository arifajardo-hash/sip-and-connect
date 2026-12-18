export const metadata = { title: "Sip & Connect", description: "Random coffee chats for your Slack Circle." };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
