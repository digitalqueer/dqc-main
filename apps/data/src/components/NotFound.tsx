import Link from "@dqc/ui/Link";
import Main from "@dqc/ui/Main";

export default function NotFound() {
  return (
    <Main>
      <h2 className="text-2xl font-semibold">Not found</h2>
      <p className="text-neutral-300">There's nothing at this address.</p>
      <Link to="/dashboard" className="w-fit">
        Go to the dashboard
      </Link>
    </Main>
  );
}
