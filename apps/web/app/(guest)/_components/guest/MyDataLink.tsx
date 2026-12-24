/** pfgdel: where a guest who joined by the link sees, and deletes, what is kept about them. */
export function MyDataLink({ code }: { code: string }) {
  return (
    <p className="pg-center">
      <a className="pg-link" href={`/p/${encodeURIComponent(code)}/my-data`}>See or delete what we keep about you</a>
    </p>
  );
}
