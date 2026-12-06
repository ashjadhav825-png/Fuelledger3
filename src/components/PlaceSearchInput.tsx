import React, { useEffect, useId, useRef, useState } from 'react';
import { useMapsLibrary } from '@vis.gl/react-google-maps';
import { MapPin, X } from 'lucide-react';
import { PlaceSuggestionItem } from '../utils/osmMappers';
import { safeParseJsonResponse } from '../utils/safeFetchJson';
import { LatLngPoint, isQuotaExceededError } from '../utils/weatherRouteUtils';

export interface SelectedPlaceValue {
  label: string;
  coords?: LatLngPoint;
}

interface PlaceSearchInputProps {
  id: string;
  label: string;
  placeholder: string;
  value: string;
  onChangeText: (text: string) => void;
  onSelectPlace: (place: SelectedPlaceValue) => void;
  accentColor?: 'teal' | 'slate';
  useGooglePlaces?: boolean;
}

interface InternalSuggestion {
  id: string;
  label: string;
  coords?: LatLngPoint;
  rawGoogleSuggestion?: google.maps.places.AutocompleteSuggestion;
}

interface BaseSearchViewProps {
  id: string;
  label: string;
  placeholder: string;
  value: string;
  accentColor: 'teal' | 'slate';
  isOpen: boolean;
  isLoading: boolean;
  suggestions: InternalSuggestion[];
  containerRef: React.RefObject<HTMLDivElement | null>;
  onInputChange: (nextText: string) => void;
  onFocusInput: () => void;
  onCloseDropdown: () => void;
  onClearInput: () => void;
  onPick: (item: InternalSuggestion) => void;
}

const BaseSearchView: React.FC<BaseSearchViewProps> = ({
  id,
  label,
  placeholder,
  value,
  accentColor,
  isOpen,
  isLoading,
  suggestions,
  containerRef,
  onInputChange,
  onFocusInput,
  onCloseDropdown,
  onClearInput,
  onPick,
}) => {
  const listboxId = useId();

  return (
    <div ref={containerRef} className="relative">
      <label
        htmlFor={id}
        className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1"
      >
        {label}
      </label>
      <div className="relative">
        <MapPin
          className={`w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none ${
            accentColor === 'teal'
              ? 'text-teal-700 dark:text-[#6EE7B7]'
              : 'text-slate-500 dark:text-slate-400'
          }`}
          aria-hidden="true"
        />
        <input
          id={id}
          type="text"
          role="combobox"
          aria-expanded={isOpen}
          aria-controls={listboxId}
          aria-autocomplete="list"
          value={value}
          onChange={(e) => onInputChange(e.target.value)}
          onFocus={onFocusInput}
          onKeyDown={(e) => {
            if (e.key === 'Escape') onCloseDropdown();
          }}
          placeholder={placeholder}
          className="w-full h-10 pl-9 pr-8 text-sm bg-white dark:bg-[#1B2329] border border-slate-300 dark:border-white/12 rounded-xl text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-emerald-400"
        />
        {value && (
          <button
            type="button"
            onClick={onClearInput}
            aria-label={`Clear ${label}`}
            className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        )}
      </div>

      {isOpen && suggestions.length > 0 && (
        <ul
          id={listboxId}
          role="listbox"
          aria-label={`${label} suggestions`}
          className="absolute z-40 mt-1 w-full bg-white dark:bg-[#243038] border border-slate-200 dark:border-white/12 rounded-xl shadow-xl max-h-56 overflow-y-auto divide-y divide-slate-100 dark:divide-white/8"
        >
          {suggestions.map((item) => (
            <li key={item.id} role="option" aria-selected={false}>
              <button
                type="button"
                onClick={() => onPick(item)}
                className="w-full px-3 py-2 text-left text-xs sm:text-sm text-slate-800 dark:text-slate-100 hover:bg-teal-50 dark:hover:bg-white/8 hover:text-teal-900 dark:hover:text-[#6EE7B7] transition-colors flex items-start gap-2"
              >
                <MapPin
                  className="w-3.5 h-3.5 text-slate-400 mt-0.5 shrink-0"
                  aria-hidden="true"
                />
                <span className="truncate">{item.label}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {isLoading && (
        <span className="sr-only" role="status">
          Loading place suggestions
        </span>
      )}
    </div>
  );
};

const GooglePlaceSearchInput: React.FC<
  Omit<PlaceSearchInputProps, 'useGooglePlaces'>
> = ({
  id,
  label,
  placeholder,
  value,
  onChangeText,
  onSelectPlace,
  accentColor = 'teal',
}) => {
  const placesLib = useMapsLibrary('places');
  const containerRef = useRef<HTMLDivElement>(null);
  const userTypedRef = useRef(false);
  const sessionTokenRef =
    useRef<google.maps.places.AutocompleteSessionToken | null>(null);

  const [suggestions, setSuggestions] = useState<InternalSuggestion[]>([]);
  const [isOpen, setIsOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    if (!placesLib || !userTypedRef.current) return;
    const trimmed = value.trim();
    if (trimmed.length < 2) {
      setSuggestions([]);
      setIsLoading(false);
      return;
    }

    let cancelled = false;
    const timer = window.setTimeout(async () => {
      try {
        setIsLoading(true);
        if (!sessionTokenRef.current) {
          sessionTokenRef.current = new placesLib.AutocompleteSessionToken();
        }
        const { suggestions: raw } =
          await placesLib.AutocompleteSuggestion.fetchAutocompleteSuggestions({
            input: trimmed,
            sessionToken: sessionTokenRef.current,
            includedRegionCodes: ['in'],
            language: 'en',
            region: 'in',
            internalUsageAttributionIds: ['gmp_mcp_codeassist_v1_aistudio'],
          });
        if (cancelled) return;
        const mapped: InternalSuggestion[] = (raw || [])
          .filter((s) => s.placePrediction?.text?.text)
          .map((s, idx) => ({
            id: s.placePrediction?.placeId || `gmp-sug-${idx}`,
            label: s.placePrediction!.text.text,
            rawGoogleSuggestion: s,
          }));
        setSuggestions(mapped);
        setIsOpen(mapped.length > 0);
      } catch (err) {
        if (isQuotaExceededError(err)) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
        if (!cancelled) setSuggestions([]);
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    }, 300);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [placesLib, value]);

  const handlePick = async (item: InternalSuggestion) => {
    userTypedRef.current = false;
    setIsOpen(false);
    setSuggestions([]);

    const prediction = item.rawGoogleSuggestion?.placePrediction;
    if (!prediction) {
      onChangeText(item.label);
      onSelectPlace({ label: item.label });
      return;
    }

    try {
      const place = prediction.toPlace();
      await place.fetchFields({
        fields: ['formattedAddress', 'displayName', 'location'],
      });
      const labelText =
        place.formattedAddress || place.displayName || item.label;
      const loc = place.location
        ? { lat: place.location.lat(), lng: place.location.lng() }
        : undefined;
      sessionTokenRef.current = null;
      onChangeText(labelText);
      onSelectPlace({ label: labelText, coords: loc });
    } catch (err) {
      if (isQuotaExceededError(err)) {
        window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
      }
      sessionTokenRef.current = null;
      onChangeText(item.label);
      onSelectPlace({ label: item.label });
    }
  };

  return (
    <BaseSearchView
      id={id}
      label={label}
      placeholder={placeholder}
      value={value}
      accentColor={accentColor}
      isOpen={isOpen}
      isLoading={isLoading}
      suggestions={suggestions}
      containerRef={containerRef}
      onInputChange={(text) => {
        userTypedRef.current = true;
        onChangeText(text);
      }}
      onFocusInput={() => {
        if (suggestions.length > 0) setIsOpen(true);
      }}
      onCloseDropdown={() => setIsOpen(false)}
      onClearInput={() => {
        userTypedRef.current = false;
        sessionTokenRef.current = null;
        onChangeText('');
        setSuggestions([]);
        setIsOpen(false);
      }}
      onPick={(item) => {
        void handlePick(item);
      }}
    />
  );
};

const OsmPlaceSearchInput: React.FC<
  Omit<PlaceSearchInputProps, 'useGooglePlaces'>
> = ({
  id,
  label,
  placeholder,
  value,
  onChangeText,
  onSelectPlace,
  accentColor = 'teal',
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const userTypedRef = useRef(false);

  const [suggestions, setSuggestions] = useState<InternalSuggestion[]>([]);
  const [isOpen, setIsOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    if (!userTypedRef.current) return;
    const trimmed = value.trim();
    if (trimmed.length < 2) {
      setSuggestions([]);
      setIsLoading(false);
      return;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        setIsLoading(true);
        const res = await fetch(
          `/api/places?q=${encodeURIComponent(trimmed)}`,
          { signal: controller.signal }
        );
        if (!res.ok) {
          setSuggestions([]);
          return;
        }
        const { data } = await safeParseJsonResponse<{
          suggestions?: PlaceSuggestionItem[];
        }>(res);
        const items = Array.isArray(data?.suggestions) ? data.suggestions : [];
        setSuggestions(
          items.map((item) => ({
            id: item.id,
            label: item.label,
            coords: item.coords,
          }))
        );
        setIsOpen(items.length > 0);
      } catch (err: unknown) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        setSuggestions([]);
      } finally {
        setIsLoading(false);
      }
    }, 300);

    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [value]);

  return (
    <BaseSearchView
      id={id}
      label={label}
      placeholder={placeholder}
      value={value}
      accentColor={accentColor}
      isOpen={isOpen}
      isLoading={isLoading}
      suggestions={suggestions}
      containerRef={containerRef}
      onInputChange={(text) => {
        userTypedRef.current = true;
        onChangeText(text);
      }}
      onFocusInput={() => {
        if (suggestions.length > 0) setIsOpen(true);
      }}
      onCloseDropdown={() => setIsOpen(false)}
      onClearInput={() => {
        userTypedRef.current = false;
        onChangeText('');
        setSuggestions([]);
        setIsOpen(false);
      }}
      onPick={(item) => {
        userTypedRef.current = false;
        onChangeText(item.label);
        setIsOpen(false);
        setSuggestions([]);
        onSelectPlace({ label: item.label, coords: item.coords });
      }}
    />
  );
};

export const PlaceSearchInput: React.FC<PlaceSearchInputProps> = ({
  useGooglePlaces = false,
  ...rest
}) => {
  if (useGooglePlaces) {
    return <GooglePlaceSearchInput {...rest} />;
  }
  return <OsmPlaceSearchInput {...rest} />;
};
