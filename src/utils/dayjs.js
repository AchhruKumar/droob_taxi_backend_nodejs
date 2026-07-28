import dayjs from 'dayjs';
import utc from 'dayjs/plugin/utc.js';
import timezone from 'dayjs/plugin/timezone.js';
import duration from "dayjs/plugin/duration.js";

dayjs.extend(utc);
dayjs.extend(timezone);
dayjs.extend(duration);

const utcTime = () => dayjs().utc().toISOString();

console.log('dayjs', dayjs().utc().toISOString());
console.log('dayjs version', dayjs().toISOString());
console.log('UTC Time', utcTime);

export {
    dayjs,
    utcTime
};