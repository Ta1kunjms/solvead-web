/** "Developed by Taikun", linked to the developer's website. Colors come from the place it is used in. */
export function DeveloperCredit({ className = "" }: { className?: string }) {
  return (
    <p className={`text-center text-xs font-semibold ${className}`}>
      Developed by{" "}
      <a
        href="https://tycoonjamesflores.vercel.app"
        target="_blank"
        rel="noopener"
        className="inline-block py-1 font-black underline underline-offset-2 hover:no-underline"
      >
        Taikun
      </a>
    </p>
  );
}
