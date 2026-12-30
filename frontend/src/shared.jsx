export const meals = ["Morning Tiffin", "Afternoon", "Night"];
export const categories = ["Breakfast", "Lunch", "Snacks", "Beverages"];
export const steps = ["Pending", "Accepted", "Preparing", "Ready", "Completed"];
export const money = (n) =>
  n == null ? "Price pending" : "₹" + n.toLocaleString("en-IN");
export async function api(path, method = "GET", body) {
  const res = await fetch("/api" + path, {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) throw Error(data?.error || "Server unavailable. Try again.");
  return data;
}
export function Order({ o, children }) {
  return (
    <article className="box mb-5">
      <div className="row flex-wrap">
        <h3>#{o._id}</h3>
        <strong>{o.status}</strong>
      </div>
      <p>
        {new Date(o.createdAt).toLocaleString("en-IN")} · {o.student?.name}
      </p>
      {o.items.map((x) => (
        <div className="row mt-2" key={x.id}>
          {x.quantity} × {x.name}
          <span>{money(x.quantity * x.price)}</span>
        </div>
      ))}
      <div className="my-4 font-bold">Total {money(o.total)}</div>
      <div className="flex flex-wrap gap-2">
        {steps.map((s, i) => (
          <span
            key={s}
            className={
              "rounded-full text-xs py-2 px-3 " +
              (i <= steps.indexOf(o.status)
                ? "bg-orange-100 text-orange-900"
                : "bg-stone-100")
            }
          >
            {s}
          </span>
        ))}
      </div>
      {children}
    </article>
  );
}
