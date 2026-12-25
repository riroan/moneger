/** 서버가 받지 않는 까닭이 사용자에게 보일 말인 것. 트랜잭션 안에서 던지면 적던 것까지 되돌리고, 핸들러가 message를 400으로 그대로 돌려준다 */
export class Refusal extends Error {}
