import IORedis from "ioredis";
import { config } from "./config";

// Общий клиент Redis (буфер сообщений + флаги «ИИ отправил» для паузы).
export const redis = new IORedis(config.redisUrl, { maxRetriesPerRequest: null });
