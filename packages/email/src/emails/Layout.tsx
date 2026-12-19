import type { CSSProperties, ReactNode } from "react";
import { Body, Container, Head, Hr, Html, Preview, Text } from "react-email";

// Email clients ignore most CSS, so the styles are inline, and plain: system
// fonts, dark text on white, one column.
const FONT =
  '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';

export const text_style: CSSProperties = {
  color: "#171717",
  fontSize: "16px",
  lineHeight: "24px",
  margin: "0 0 16px",
};

export const small_style: CSSProperties = {
  ...text_style,
  color: "#525252",
  fontSize: "14px",
  lineHeight: "20px",
};

export const button_style: CSSProperties = {
  backgroundColor: "#171717",
  color: "#ffffff",
  display: "inline-block",
  fontSize: "16px",
  fontWeight: 600,
  padding: "12px 20px",
  textDecoration: "none",
};

export const link_style: CSSProperties = {
  color: "#171717",
  textDecoration: "underline",
  wordBreak: "break-all",
};

/**
 * Every email's frame: the preview line inbox lists show, the message, and a
 * footer that says which site sent it.
 */
export function EmailLayout({
  preview,
  host,
  children,
}: {
  preview: string;
  /** The site that sent it, e.g. data.dqc.dev. */
  host: string;
  children: ReactNode;
}) {
  return (
    <Html lang="en">
      <Head />
      <Preview>{preview}</Preview>
      <Body style={{ backgroundColor: "#ffffff", fontFamily: FONT, margin: 0 }}>
        <Container style={{ maxWidth: "480px", padding: "32px 24px" }}>
          {children}
          <Hr style={{ borderColor: "#e5e5e5", margin: "32px 0 16px" }} />
          <Text style={{ ...small_style, margin: 0 }}>
            Sent by {host}, for the Digital Queer Collective.
          </Text>
        </Container>
      </Body>
    </Html>
  );
}
