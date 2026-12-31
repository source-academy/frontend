/** Stands in for a component that only needs to show its children. */
function PassThrough({ children }: React.PropsWithChildren) {
  return <div>{children}</div>;
}

export default PassThrough;
