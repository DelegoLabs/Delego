"use client";

import { useEffect, useRef, useState } from "react";
import { useDataSaver } from "../../hooks/useDataSaver";

export function DataSaverChip() {
  const { mode, reducedModeActive, setMode } = useDataSaver();
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    document.documentElement.dataset.dataSaver = String(reducedModeActive);
    return () => {
      delete document.documentElement.dataset.dataSaver;
    };
  }, [reducedModeActive]);

  useEffect(() => {
    if (!open) return;

    function onClickOutside(event: MouseEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    }

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }

    document.addEventListener("mousedown", onClickOutside);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onClickOutside);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  return (
    <div className="data-saver-control" ref={containerRef}>
      <button
        type="button"
        className="data-saver-chip focus-visible-ring"
        aria-label={`Data saver ${reducedModeActive ? "on" : "off"}. Configure data saver`}
        aria-expanded={open}
        aria-haspopup="dialog"
        onClick={() => setOpen((previous) => !previous)}
      >
        <span>Data saver</span>
        <span className="data-saver-chip-status">
          {reducedModeActive ? "On" : "Off"}
        </span>
      </button>

      {open && (
        <div
          className="data-saver-popover"
          role="dialog"
          aria-label="Data saver settings"
          aria-modal="false"
        >
          <div className="data-saver-popover-heading">
            <strong>Reduced data mode</strong>
            <span>{mode === "auto" ? "Automatic" : "Manual"}</span>
          </div>
          <p>
            {reducedModeActive
              ? "Data saver is reducing bandwidth use:"
              : "Turn on data saver to reduce bandwidth use:"}
          </p>
          <ul>
            <li>Link prefetching is disabled.</li>
            <li>Charts use summary views instead of full visualizations.</li>
            <li>Product images load only when requested.</li>
            <li>Animations and transitions are minimized.</li>
          </ul>
          <button
            type="button"
            className="data-saver-popover-toggle"
            aria-pressed={reducedModeActive}
            onClick={() => setMode(reducedModeActive ? "off" : "on")}
          >
            Turn data saver {reducedModeActive ? "off" : "on"}
          </button>
        </div>
      )}
    </div>
  );
}
