import { CalendarDays, Clock, MapPin } from "lucide-react";
import { formatBnDate } from "../lib/api";
import type { ClubEvent } from "../types";

interface EventsProps {
  events: ClubEvent[];
}

export function Events({ events }: EventsProps) {
  return (
    <div className="space-y-6">
      <div className="border-b border-stone-200 pb-4">
        <p className="text-xs tracking-[0.14em] uppercase text-[#8A6D2F] font-medium">
          কার্যক্রম ও অনুষ্ঠান
        </p>
        <h2 className="text-2xl sm:text-3xl font-bold text-stone-900">
          ইভেন্টসমূহ
        </h2>
      </div>

      {events.length === 0 ? (
        <div className="bg-white border border-stone-200 p-10 text-center text-sm text-stone-500">
          বর্তমানে কোনো ইভেন্ট নির্ধারিত নেই।
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {events.map((event) => (
            <article
              key={event.id}
              className="bg-white border border-stone-200 p-6 flex flex-col justify-between gap-4"
            >
              <div className="space-y-3">
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-medium text-[#0B5335]">
                  <span className="inline-flex items-center gap-1.5">
                    <CalendarDays className="w-3.5 h-3.5" />
                    {formatBnDate(event.date)}
                  </span>
                  {event.time && (
                    <span className="inline-flex items-center gap-1.5 text-stone-600">
                      <Clock className="w-3.5 h-3.5" />
                      {event.time}
                    </span>
                  )}
                </div>
                <h3 className="text-xl font-bold text-stone-900 leading-snug">
                  {event.title}
                </h3>
                {event.description && (
                  <p className="text-sm text-stone-600 leading-relaxed whitespace-pre-line">
                    {event.description}
                  </p>
                )}
              </div>

              {event.location && (
                <div className="pt-4 border-t border-stone-200 flex items-start gap-2 text-xs text-stone-600">
                  <MapPin className="w-4 h-4 text-[#0B5335] shrink-0 mt-0.5" />
                  <span>{event.location}</span>
                </div>
              )}
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
