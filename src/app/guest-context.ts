/** What the signed-out screens can ask of the layout around them. */
export interface GuestContext {
  /**
   * The screen is showing beside another person's session, so nothing will move on
   * after a sign-in: the screen does it itself.
   */
  stays: boolean;
  /** Replaces the screen with the 403 page for an account with no profile. */
  showNoProfile: (reference: string) => void;
}
