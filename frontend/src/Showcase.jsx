import { useRef, useState, useEffect } from "react";
import { ChevronLeft, ChevronRight, ShoppingBag } from "lucide-react";
import { money } from "./shared";
const tones = {
  "sambar-rice": "#fc922c",
  "curd-rice": "#c6f2cc",
  "vegetable-biryani": "#d2eb8f",
  "chicken-biryani": "#fc685b",
  naan: "#fecd42",
  "chicken-rice": "#fc9469",
  "vegetable-fried-rice": "#6bede2",
  "chicken-fried-rice": "#dbaceb",
  "vegetable-noodles": "#fd9eae",
  "chicken-noodles": "#a2e7fc",
};
export default function Showcase({
  list,
  policy,
  admin,
  quantity,
  order,
  browseOnly = false,
}) {
  const rail = useRef(null),
    thumbs = useRef(null),
    [index, setIndex] = useState(0);
  const key = list.map((x) => x._id).join();
  useEffect(() => {
    setIndex(0);
    if (rail.current) rail.current.scrollLeft = 0;
  }, [key]);
  useEffect(() => {
    const strip = thumbs.current,
      el = strip?.children[index];
    if (el)
      strip.scrollTo({
        left: el.offsetLeft - strip.clientWidth / 2 + el.clientWidth / 2,
        behavior: "smooth",
      });
  }, [index]);
  if (!list.length) return <p>No dishes found.</p>;
  function go(i) {
    rail.current.scrollTo({
      left: rail.current.clientWidth * ((i + list.length) % list.length),
      behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "instant"
        : "smooth",
    });
  }
  return (
    <section className="showcase" aria-label="Dish showcase">
      <div
        className="rail"
        ref={rail}
        onScroll={(e) =>
          setIndex(
            Math.round(
              e.currentTarget.scrollLeft / e.currentTarget.clientWidth,
            ),
          )
        }
      >
        {list.map((x, i) => {
          const state = !policy.open
            ? "Canteen closed"
            : policy.vegetarianOnly && !x.vegetarian
              ? "Vegetarian only today"
              : !x.price
                ? "Awaiting price"
                : !policy.ids.includes(x._id)
                  ? "Not on today's menu"
                  : !x.available
                    ? "Sold out"
                    : "Available today";
          const active = state === "Available today";
          return (
            <article
              key={x._id}
              aria-hidden={index !== i}
              inert={index !== i}
              className="dish"
              style={{
                "--tone":
                  tones[x.image.split("/").pop().split(".")[0]] || "#ffca96",
              }}
            >
              <img
                className="platter"
                src={x.image}
                alt={x.name}
                loading={i < 2 ? "eager" : "lazy"}
              />
              <div className="copy">
                <div className="kicker">
                  <span className={x.vegetarian ? "green" : "red"} />
                  {x.vegetarian ? "VEG" : "NON-VEG"} &nbsp; / &nbsp;{" "}
                  {x.preview ? "FOOD PREVIEW" : x.meal}
                </div>
                <h1>{x.name}</h1>
                <p>{x.description}</p>
                {!browseOnly && (
                  <div className="pricing">
                    <strong>
                      {x.preview ? "Menu preview" : money(x.price)}
                    </strong>
                    <span>
                      {x.preview && policy.open ? "Not published yet" : state}
                    </span>
                  </div>
                )}
                {!browseOnly && !admin && (
                  <div className="flex items-center flex-wrap gap-3">
                    <button
                      className="order"
                      disabled={!active}
                      onClick={() => order(x)}
                    >
                      <ShoppingBag /> ORDER NOW
                    </button>
                    {(active || (!policy.open && !x.preview)) && quantity(x)}
                  </div>
                )}
              </div>
            </article>
          );
        })}
      </div>
      {list.length > 1 && (
        <div className="strip">
          <button aria-label="Previous dish" onClick={() => go(index - 1)}>
            <ChevronLeft />
          </button>
          <div className="thumbs" ref={thumbs}>
            {list.map((x, i) => (
              <button
                key={x._id}
                aria-label={"Show " + x.name}
                aria-current={index === i}
                onClick={() => go(i)}
              >
                <img src={x.image} alt="" />
                {x.name}
              </button>
            ))}
          </div>
          <button aria-label="Next dish" onClick={() => go(index + 1)}>
            <ChevronRight />
          </button>
        </div>
      )}
    </section>
  );
}
