import { MESSENGER_URL, PHONE } from '../text.ts';

export function HelpLine() {
  return (
    <div className="help-line">
      <p>Need help?</p>
      <a href={MESSENGER_URL} target="_blank" rel="noopener noreferrer">
        Message us
      </a>
      <a href={PHONE.href} rel="noopener noreferrer">
        {PHONE.label}
      </a>
    </div>
  );
}
