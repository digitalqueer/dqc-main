import { Button, Heading, Link, Section, Text } from "react-email";
import {
  button_style,
  EmailLayout,
  link_style,
  small_style,
  text_style,
} from "./Layout";

export interface SignInLinkProps {
  /** The link that signs them in. */
  url: string;
  /** The site they asked to sign in to, e.g. data.dqc.dev. */
  host: string;
  /** How long the link works. */
  minutes: number;
}

/** A magic link: signs in (or signs up) whoever opens it, once. */
export function SignInLink({ url, host, minutes }: SignInLinkProps) {
  return (
    <EmailLayout preview={`Your link to sign in to ${host}`} host={host}>
      <Heading
        as="h1"
        style={{ ...text_style, fontSize: "24px", lineHeight: "32px" }}
      >
        Sign in to {host}
      </Heading>
      <Text style={text_style}>
        Use this button to sign in. It works once, for the next {minutes}{" "}
        minutes. If you don't have an account yet, signing in makes one.
      </Text>
      <Section style={{ margin: "0 0 24px" }}>
        <Button href={url} style={button_style}>
          Sign in
        </Button>
      </Section>
      <Text style={small_style}>
        If the button doesn't work, copy this link into your browser:{" "}
        <Link href={url} style={link_style}>
          {url}
        </Link>
      </Text>
      <Text style={small_style}>
        If you didn't ask to sign in, you can ignore this email. No one can sign
        in without the link.
      </Text>
    </EmailLayout>
  );
}

// What `pnpm --filter @dqc/email preview` shows.
SignInLink.PreviewProps = {
  url: "https://data.dqc.dev/api/auth/magic-link/verify?token=preview",
  host: "data.dqc.dev",
  minutes: 10,
} satisfies SignInLinkProps;
