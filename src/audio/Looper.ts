export type Looper = Pick<
  import("./Transport").Transport,
  "setLoop" | "clearLoop"
>;
