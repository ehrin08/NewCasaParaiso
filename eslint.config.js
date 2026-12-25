import reactHooks from 'eslint-plugin-react-hooks';
import { defineConfig, globalIgnores } from 'eslint/config';
import tseslint from 'typescript-eslint';

export default defineConfig(
  globalIgnores([
    'dist/',
    '.wrangler/',
    '.claude/',
    'docs/',
    'supabase/.temp/',
    'test-results/',
    'playwright-report/',
  ]),
  {
    files: ['**/*.{js,ts,tsx}'],
    extends: [tseslint.configs.recommended],
  },
  {
    files: ['src/**/*.{ts,tsx}'],
    extends: [reactHooks.configs.flat.recommended],
  },
  {
    // Database connections go through one helper, which always checks the certificate.
    files: ['**/*.{js,ts,tsx}'],
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          selector:
            "Property:matches([key.name='rejectUnauthorized'], [key.value='rejectUnauthorized'])[value.value=false]",
          message: 'TLS checking is never switched off.',
        },
        {
          selector:
            "AssignmentExpression[left.property.name='rejectUnauthorized'][right.value=false]",
          message: 'TLS checking is never switched off.',
        },
        {
          selector: 'ImportExpression[source.value=/^pg($|\\/)/]',
          message: 'Connect through scripts/lib/db.ts.',
        },
      ],
      '@typescript-eslint/no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              regex: '^pg($|/)',
              allowTypeImports: true,
              message: 'Connect through scripts/lib/db.ts.',
            },
          ],
        },
      ],
    },
  },
  {
    files: ['scripts/lib/db.ts'],
    rules: { '@typescript-eslint/no-restricted-imports': 'off' },
  },
);
