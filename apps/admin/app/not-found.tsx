import Link from "next/link";

export default function NotFound() {
  return (
    <div className="center">
      <h1>Not here</h1>
      <p>This page does not exist, or your role cannot open it.</p>
      <p>
        <Link href="/">Back to today</Link>
      </p>
    </div>
  );
}
