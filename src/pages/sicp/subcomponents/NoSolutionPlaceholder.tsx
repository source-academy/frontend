import TextbookLink from 'src/features/textbook/TextbookLink';

function NoSolutionPlaceholder() {
  return (
    <span>
      There is currently no solution available for this exercise. This textbook adaptation is a
      community effort. Do consider contributing by providing a solution for this exercise.
      Instructions on how to contribute can be found at{' '}
      <TextbookLink href="https://github.com/source-academy/sicp/wiki/Contributing-Exercise-Solutions">
        https://github.com/source-academy/sicp/wiki/Contributing-Exercise-Solutions
      </TextbookLink>
      .
    </span>
  );
}

export default NoSolutionPlaceholder;
