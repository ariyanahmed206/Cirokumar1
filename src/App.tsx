import { useEffect } from "react";

const TARGET_URL = "https://chirakumar-kez8wpw5.manus.space";

export default function App() {
  useEffect(() => {
    window.location.replace(TARGET_URL);
  }, []);

  return null;
}
