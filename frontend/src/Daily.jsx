import { useState, useEffect } from "react";
import { api, money } from "./shared";
export default function Daily({ menu, today, busy, run }) {
  const [date, pick] = useState(today),
    [plan, setPlan] = useState(null),
    [ids, select] = useState([]),
    [message, say] = useState("");
  useEffect(() => {
    let active = true;
    setPlan(null);
    say("");
    if (date && date >= today)
      api("/daily/" + date)
        .then((p) => {
          if (active) {
            setPlan(p);
            select(p.draft ?? p.ids);
          }
        })
        .catch((e) => {
          if (active) say(e.message);
        });
    return () => {
      active = false;
    };
  }, [date, today]);
  const chosen = menu.filter(
    (x) => ids.includes(x._id) && (!plan?.vegetarianOnly || x.vegetarian),
  );
  return (
    <section className="box">
      <div className="row flex-wrap">
        <h3>Daily menu</h3>
        <label>
          Service date (IST){" "}
          <input
            type="date"
            min={today}
            value={date}
            disabled={busy}
            className="p-3"
            onChange={(e) => pick(e.target.value)}
          />
        </label>
      </div>
      {message && (
        <p role="status" className="py-3 font-bold">
          {message}
        </p>
      )}
      {!date || date < today ? (
        <p>Select today or a future date.</p>
      ) : !plan ? (
        !message && <p>Loading menu...</p>
      ) : (
        <>
          <p className="my-4">
            {plan.day} &middot;{" "}
            {plan.vegetarianOnly ? "Vegetarian only on Thursdays" : "All diets"}{" "}
            &middot; {plan.published ? "Published" : "Unpublished"}
          </p>
          <p>
            {plan.draft && "Showing your saved draft. "}
            {!plan.open && "Weekend menu for browsing only. "}Save a draft
            privately or publish the selection. Clear all dishes to unpublish.
          </p>
          <div className="grid sm:grid-cols-2 gap-3 my-5">
            {menu.map((x) => {
              const locked = plan.vegetarianOnly && !x.vegetarian;
              return (
                <label
                  key={x._id}
                  className={
                    "flex items-center gap-3 p-3 rounded-xl border " +
                    (locked
                      ? "opacity-50"
                      : ids.includes(x._id)
                        ? "border-orange-500 bg-orange-50"
                        : "border-stone-200")
                  }
                >
                  <input
                    type="checkbox"
                    aria-label={x.name}
                    className="accent-orange-600 size-5"
                    disabled={locked || busy}
                    checked={!locked && ids.includes(x._id)}
                    onChange={(e) => {
                      say("");
                      select(
                        e.target.checked
                          ? [...ids, x._id]
                          : ids.filter((id) => id !== x._id),
                      );
                    }}
                  />
                  <img
                    src={x.image}
                    alt=""
                    className="size-14 rounded-lg object-cover"
                  />
                  <span>
                    {x.name}
                    <p>
                      {x.meal} &middot; {money(x.price)} &middot;{" "}
                      {x.vegetarian ? "Veg" : "Non-veg"}
                      {!x.available ? " (unavailable)" : ""}
                    </p>
                  </span>
                </label>
              );
            })}
          </div>
          <div className="row flex-wrap">
            <span>{chosen.length} selected</span>
            <button
              disabled={busy}
              onClick={() =>
                run(async () => {
                  const result = await api("/daily/" + date, "PUT", {
                    ids: chosen.map((x) => x._id),
                    draft: true,
                  });
                  setPlan(result);
                  say("Draft saved for " + date);
                })
              }
            >
              Save draft
            </button>
            <button
              className="btn"
              disabled={busy || (!chosen.length && !plan.published)}
              onClick={() =>
                run(async () => {
                  const result = await api("/daily/" + date, "PUT", {
                    ids: chosen.map((x) => x._id),
                  });
                  setPlan(result);
                  select(result.ids);
                  say(
                    (result.published
                      ? "Menu published for "
                      : "Menu unpublished for ") + date,
                  );
                })
              }
            >
              {chosen.length ? "Publish menu" : "Unpublish menu"}
            </button>
          </div>
        </>
      )}
    </section>
  );
}
