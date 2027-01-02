import path from 'node:path';

// Bulk suppressions would not do: the ESLint of the dev server does not apply them

const toPosix = file => file.split(path.sep).join('/');

export default {
  meta: {
    type: 'problem',
    docs: { description: 'Forbid imports from commons into features and routes' },
    messages: {
      forbidden:
        'commons knows no feature (docs/source-layout.md): move the code to the feature, or the shared type down to commons.'
    },
    schema: [
      {
        type: 'object',
        description: 'The imports that are still allowed, for each file',
        additionalProperties: { type: 'array', items: { type: 'string' } }
      }
    ]
  },
  create(context) {
    const src = path.join(context.cwd, 'src');
    const allowed = context.options[0]?.[toPosix(path.relative(context.cwd, context.filename))] ?? [];

    function check(node) {
      const specifier = node.source?.value;
      if (typeof specifier !== 'string') {
        return;
      }
      let target;
      if (specifier.startsWith('.')) {
        target = toPosix(
          path.relative(src, path.resolve(path.dirname(context.filename), specifier))
        );
      } else if (specifier.startsWith('src/')) {
        target = specifier.slice('src/'.length);
      }
      if (/^(features|routes)(\/|$)/.test(target) && !allowed.includes(target)) {
        context.report({ node: node.source, messageId: 'forbidden' });
      }
    }

    return {
      ImportDeclaration: check,
      ExportNamedDeclaration: check,
      ExportAllDeclaration: check,
      ImportExpression: check
    };
  }
};
