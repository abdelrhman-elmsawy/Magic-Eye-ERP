export default function SkipLink({
  language = "en",
  targetId = "main-content"
}) {
  return (
    <a className="app-skip-link" href={`#${targetId}`}>
      {language === "ar" ? "تخطي إلى المحتوى الرئيسي" : "Skip to main content"}
    </a>
  );
}
