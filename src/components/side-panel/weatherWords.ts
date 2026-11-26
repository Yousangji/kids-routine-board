import type { Pm25Level, WeatherCondition, WeatherPictureId } from "@/lib/api/contracts";

type Picture = { readonly src: string; readonly label: string };

/** The sky of the day, as a word and a picture. */
export const CONDITION: Readonly<Record<WeatherCondition, Picture>> = {
  clear: { src: "/pictures/weather-clear.svg", label: "맑음" },
  partlyCloudy: { src: "/pictures/weather-partly.svg", label: "구름 조금" },
  cloudy: { src: "/pictures/weather-cloudy.svg", label: "흐림" },
  fog: { src: "/pictures/weather-fog.svg", label: "안개" },
  rain: { src: "/pictures/weather-rain.svg", label: "비" },
  snow: { src: "/pictures/weather-snow.svg", label: "눈" },
  thunder: { src: "/pictures/weather-thunder.svg", label: "천둥번개" },
};

export const UNKNOWN_SKY: Picture = { src: "/pictures/weather-unknown.svg", label: "하늘 정보 없음" };

/** Korean PM2.5 bands as they are said aloud. */
export const PM25_WORD: Readonly<Record<Pm25Level, string>> = {
  good: "좋음",
  moderate: "보통",
  bad: "나쁨",
  veryBad: "매우 나쁨",
};

/** Things to bring or wear. */
export const BRING: Readonly<Record<WeatherPictureId, Picture>> = {
  umbrella: { src: "/pictures/weather-umbrella.svg", label: "우산" },
  thickCoat: { src: "/pictures/weather-coat.svg", label: "두꺼운 외투" },
  lightJacket: { src: "/pictures/weather-jacket.svg", label: "얇은 겉옷" },
  mask: { src: "/pictures/weather-mask.svg", label: "마스크" },
  unknown: { src: "/pictures/weather-unknown.svg", label: "알 수 없음" },
};

export const degrees = (value: number | null) => (value === null ? "–" : `${value}°`);
