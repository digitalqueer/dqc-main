// The sign-in emails, with their subjects, ready for sendEmail.
import type { ReactElement } from "react";
import { SignInLink, type SignInLinkProps } from "./emails/SignInLink";
import { SignInWithDqc, type SignInWithDqcProps } from "./emails/SignInWithDqc";

export interface EmailMessage {
  subject: string;
  react: ReactElement;
}

/** A magic link. */
export function signInLinkEmail(props: SignInLinkProps): EmailMessage {
  return {
    subject: `Your link to sign in to ${props.host}`,
    react: <SignInLink {...props} />,
  };
}

/** For an account that signs in with DQC, sent in place of a magic link. */
export function signInWithDqcEmail(props: SignInWithDqcProps): EmailMessage {
  return {
    subject: `Sign in to ${props.host} with DQC`,
    react: <SignInWithDqc {...props} />,
  };
}
