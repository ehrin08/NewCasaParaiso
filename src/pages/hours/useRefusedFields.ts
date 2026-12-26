import { useState } from 'react';
import { flushSync } from 'react-dom';

/** What the server refused, shown for as long as that value is unchanged. */
export function useRefusedFields<Field extends string>(fields: {
  errors: Partial<Record<Field, string>>;
  focus: (field: Field) => void;
}) {
  const [refused, setRefused] = useState<
    Partial<Record<Field, { message: string; value: string }>>
  >({});

  return {
    errorOf(field: Field, values: Record<Field, string>) {
      const refusal = refused[field];
      return (
        fields.errors[field] ?? (refusal?.value === values[field] ? refusal.message : null)
      );
    },
    clear: () => setRefused({}),
    /**
     * Marks the fields that are on the screen, in screen order, and focuses the first.
     * False when none of them is.
     */
    mark(
      found: Partial<Record<string, string>>,
      values: Record<Field, string>,
      shown: (field: Field) => boolean = () => true,
    ) {
      const marked = (Object.keys(values) as Field[]).filter(
        (field) => found[field] && shown(field),
      );
      if (!marked.length) return false;
      // Drawn before focus moves, so that the message is read with the field.
      flushSync(() =>
        setRefused(
          Object.fromEntries(
            marked.map((field) => [field, { message: found[field]!, value: values[field] }]),
          ) as Partial<Record<Field, { message: string; value: string }>>,
        ),
      );
      fields.focus(marked[0]!);
      return true;
    },
  };
}
