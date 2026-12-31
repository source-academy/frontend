type Props = React.PropsWithChildren;

/** Stands in for a component that only needs to show its children. */
function PassThrough({ children }: Props) {
  return <div>{children}</div>;
}

export default PassThrough;
