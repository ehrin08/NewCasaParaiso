export function ReferenceCode({ code }: { code: string }) {
  return (
    <p className="reference">
      Reference code: <span>{code}</span>
    </p>
  );
}
