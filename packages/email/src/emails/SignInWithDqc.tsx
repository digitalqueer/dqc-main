import { Button, Heading, Section, Text } from "react-email";
import { button_style, EmailLayout, small_style, text_style } from "./Layout";

export interface SignInWithDqcProps {
  /** The site's sign-in page. */
  login_url: string;
  /** The site they asked to sign in to, e.g. data.dqc.dev. */
  host: string;
}

/**
 * Sent instead of a magic link to an account that signs in with DQC (every
 * admin's does), so a link in an inbox is never a way into the dashboard.
 */
export function SignInWithDqc({ login_url, host }: SignInWithDqcProps) {
  return (
    <EmailLayout preview={`Sign in to ${host} with DQC`} host={host}>
      <Heading
        as="h1"
        style={{ ...text_style, fontSize: "24px", lineHeight: "32px" }}
      >
        Sign in to {host} with DQC
      </Heading>
      <Text style={text_style}>
        Someone asked for a link to sign in to {host} with this email. Your
        account signs in with DQC's sign-in service, so no link was sent. To
        sign in, go to the sign-in page and choose Sign In with DQC.
      </Text>
      <Section style={{ margin: "0 0 24px" }}>
        <Button href={login_url} style={button_style}>
          Go to the sign-in page
        </Button>
      </Section>
      <Text style={small_style}>
        If you didn't ask to sign in, you can ignore this email.
      </Text>
    </EmailLayout>
  );
}

// What `pnpm --filter @dqc/email preview` shows.
SignInWithDqc.PreviewProps = {
  login_url: "https://data.dqc.dev/login",
  host: "data.dqc.dev",
} satisfies SignInWithDqcProps;
