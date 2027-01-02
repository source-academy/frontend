import { RuleTester } from 'eslint';
import rule from './commons-knows-no-feature.mjs';

const filename = `${process.cwd()}/src/commons/utils/file.js`;
const options = [{ 'src/commons/utils/file.js': ['features/sicp/queries'] }];
const errors = [{ messageId: 'forbidden' }];

const tester = new RuleTester();
tester.run('commons-knows-no-feature', rule, {
  valid: [
    { code: "import a from 'src/commons/featureFlags';", filename },
    { code: "import a from '../featureFlags/useFeature';", filename },
    { code: "import a from 'react';", filename },
    { code: "import a from 'src/features/sicp/queries';", filename, options },
    { code: "import a from '../../features/sicp/queries';", filename, options }
  ],
  invalid: [
    { code: "import a from 'src/features/sicp/queries';", filename, errors },
    { code: "import a from '../../routes/academyRoutes';", filename, errors },
    { code: "export * from '../../features/sicp/queries';", filename, errors },
    { code: "export { a } from 'src/features/sicp/queries';", filename, errors },
    { code: "const a = import('src/features/sicp/queries');", filename, errors },
    { code: "import a from 'src/features/sicp/data';", filename, options, errors }
  ]
});
