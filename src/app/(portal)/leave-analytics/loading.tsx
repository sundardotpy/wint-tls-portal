// Skeleton shown while the Leave analytics page loads.
export default function Loading() {
  return (
    <div className="px-5 pb-10 md:px-8" aria-busy="true" aria-label="Loading leave analytics">
      <div className="skeleton mb-2 mt-5 h-11 w-72 max-w-full" />
      <div className="skeleton mb-5 h-4 w-52" />
      <div className="mb-5 flex gap-2">{[0, 1, 2, 3, 4].map((i) => <div key={i} className="skeleton h-10 w-28 rounded-full" />)}</div>
      <div className="skeleton mb-5 h-24" />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">{[0, 1, 2, 3].map((i) => <div key={i} className="skeleton h-24" />)}</div>
      <div className="skeleton mt-5 h-72" />
    </div>
  );
}
