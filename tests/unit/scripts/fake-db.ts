// Records the SQL a function runs and answers from a list. No database.
export interface Statement {
  text: string;
  values: unknown[];
}

export function fakeDb(
  answer: (statement: Statement) => Record<string, unknown>[] | Error = () => [],
) {
  const statements: Statement[] = [];
  return {
    statements,
    texts: () => statements.map((statement) => statement.text),
    async query(text: string, values: unknown[] = []) {
      const statement = { text: text.replace(/\s+/g, ' ').trim(), values };
      statements.push(statement);
      const rows = answer(statement);
      if (rows instanceof Error) throw rows;
      return { rows, rowCount: rows.length };
    },
  };
}
