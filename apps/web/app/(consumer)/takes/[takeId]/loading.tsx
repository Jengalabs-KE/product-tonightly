export default function LoadingTake() {
  return (
    <div className="c-wrap" style={{ paddingTop: "3rem" }} aria-busy="true">
      <span className="tn-spinner tn-spinner-primary" aria-label="Loading" />
    </div>
  );
}
