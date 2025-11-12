"use client";

import { useEffect, useState } from "react";

const PageRefreshOverlay = () => {
  const [isRefreshing, setIsRefreshing] = useState(false);

  useEffect(() => {
    // Detect page refresh/reload
    const handleBeforeUnload = () => {
      setIsRefreshing(true);
    };

    // Listen for beforeunload event (F5, refresh button, navigation)
    window.addEventListener("beforeunload", handleBeforeUnload);

    // Also show overlay on page load if user was on this page before
    const handlePageShow = (event: PageTransitionEvent) => {
      if (event.persisted) {
        setIsRefreshing(false);
      }
    };

    window.addEventListener("pageshow", handlePageShow);

    return () => {
      window.removeEventListener("beforeunload", handleBeforeUnload);
      window.removeEventListener("pageshow", handlePageShow);
    };
  }, []);

  return (
    <>
      {isRefreshing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black bg-opacity-50 backdrop-blur-sm transition-all duration-300">
          <div className="bg-dark-200 p-8 rounded-2xl flex flex-col items-center gap-4 border border-primary-200/20 animate-in fade-in scale-in duration-300">
            <svg className="animate-spin h-12 w-12 text-primary-200" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z"></path>
            </svg>
            <p className="text-center font-medium text-light-100">Refreshing page...</p>
          </div>
        </div>
      )}
    </>
  );
};

export default PageRefreshOverlay;
