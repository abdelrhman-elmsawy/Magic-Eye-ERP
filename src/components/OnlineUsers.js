import { useMemo } from "react";
import { Wifi, Circle } from "lucide-react";
import { safeText } from "../utils/strings"; // Import safeText

/* =====================================
   HELPERS
===================================== */

function isOnline(
  lastSeen
) {
  if (!lastSeen)
    return false;

  const diff =
    Date.now() -
    new Date(
      lastSeen
    ).getTime();

  return (
    diff <=
    5 * 60 * 1000
  ); // 5 min
}

/* =====================================
   COMPONENT
===================================== */

export default function OnlineUsers({
  users = []
}) {
  const activeUsers =
    useMemo(() => {
      return users.filter(
        (u) =>
          isOnline(
            u.last_seen
          )
      );
    }, [users]);

  const count =
    activeUsers.length;

  const preview =
    activeUsers.slice(
      0,
      3
    );

  /* =====================================
     UI
  ===================================== */

  return (
    <div className="badge flex items-center gap-3 px-4 py-2 rounded-2xl text-white border border-white/10 bg-gradient-to-br from-emerald-600 to-green-500 shadow-lg">

      <Wifi size={16} />

      <span className="font-bold text-sm whitespace-nowrap">
        Online:
        <span className="ml-1">
          {count}
        </span>
      </span>

      {count === 0 ? (
        <span className="text-xs opacity-80">
          No active users
        </span>
      ) : (
        <div className="flex items-center gap-2 ml-1">

          {preview.map(
            (
              user,
              i
            ) => {
              const letter =
                user.username
                  ?.charAt(
                    0
                  )
                  .toUpperCase() ||
                "?";

              return (
                <div
                  key={
                    user.id ||
                    i
                  }
                  title={`${safeText(user.username)} • Active now`} // Use safeText
                  className="relative w-7 h-7 rounded-full bg-white/15 grid place-items-center text-[11px] font-bold"
                >
                  {letter}

                  <Circle
                    size={8}
                    fill="lime"
                    color="lime"
                    className="absolute bottom-[1px] right-[1px]"
                  />
                </div>
              );
            }
          )}

          {count > 3 && (
            <div className="text-xs font-semibold opacity-90">
              +{count - 3}
            </div>
          )}

        </div>
      )}

    </div>
  );
}
