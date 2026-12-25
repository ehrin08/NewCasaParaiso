/** The message under a field. */
export function FieldError({ id, error }: { id: string; error?: string | null }) {
  if (!error) return null;
  return (
    <p className="error" id={id}>
      <span className="mark" aria-hidden="true">
        !
      </span>
      {error}
    </p>
  );
}
