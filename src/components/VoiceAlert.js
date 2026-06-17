import {
  useEffect,
  useRef
} from "react";

/* =====================================
   COMPONENT
===================================== */

export default function VoiceAlert({
  products = [],
  installments = [],
  enabled = true,
  lang = "en-US"
}) {
  const firstRun =
    useRef(true);

  const lastMessage =
    useRef("");

  const timer =
    useRef(null);

  useEffect(() => {
    if (
      firstRun.current
    ) {
      firstRun.current =
        false;
      return;
    }

    if (
      !enabled ||
      !(
        "speechSynthesis" in
        window
      )
    ) {
      return;
    }

    clearTimeout(
      timer.current
    );

    timer.current =
      setTimeout(
        () => {
          const outStock =
            products.filter(
              (p) =>
                Number(
                  p.quantity
                ) === 0
            );

          const lowStock =
            products.filter(
              (p) => {
                const q =
                  Number(
                    p.quantity
                  );

                return (
                  q > 0 &&
                  q <= 3
                );
              }
            );

          const debts =
            installments.filter(
              (x) =>
                Number(
                  x.remaining
                ) > 0
            );

          let text =
            "";

          if (
            outStock.length
          ) {
            text += `${outStock.length} products are out of stock. `;
          }

          if (
            lowStock.length
          ) {
            text += `${lowStock.length} products have low stock. `;
          }

          if (
            debts.length
          ) {
            text += `${debts.length} unpaid installments need attention.`;
          }

          text =
            text.trim();

          if (
            !text ||
            text ===
              lastMessage.current
          ) {
            return;
          }

          lastMessage.current =
            text;

          window.speechSynthesis.cancel();

          const msg =
            new SpeechSynthesisUtterance(
              text
            );

          msg.lang =
            lang;

          msg.rate =
            1;

          msg.pitch =
            1;

          msg.volume =
            1;

          window.speechSynthesis.speak(
            msg
          );
        },
        1200
      );

    return () => {
      clearTimeout(
        timer.current
      );
    };
  }, [
    products,
    installments,
    enabled,
    lang
  ]);

  return null;
}