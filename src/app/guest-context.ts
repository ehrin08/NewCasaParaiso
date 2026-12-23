/** What the signed-out screens can ask of the layout around them. */
export interface GuestContext {
  /** Replaces the screen with the 403 page for an account with no profile. */
  showNoProfile: (reference: string) => void;
}
