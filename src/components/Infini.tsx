/** Le symbole du dojo, redessiné d'après l'image fournie : net à toutes les tailles. Décoratif. */
export function Infini({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="250 405 240 110" aria-hidden="true">
      <defs><linearGradient id="infini" gradientUnits="userSpaceOnUse" x1="255" x2="484" y1="440" y2="480"><stop stopColor="#f21a22" /><stop offset=".32" stopColor="#e2171d" /><stop offset=".5" stopColor="#c2171b" /><stop offset=".72" stopColor="#951318" /><stop offset="1" stopColor="#7a1119" /></linearGradient></defs>
      <path fill="url(#infini)" d="M359 476.5C344 495 326 507 305 507 277 507 255 486 255 459 255 431 277 410.5 307 410.5 333 410.5 351 424 368 442 380 455 388 467 398 478 408 488 419 493 433 493 455 493 470.5 477 470.5 456 470.5 436 455 420.5 434 420.5 415 420.5 396 428 380 445.5L377 443.5C393 424 412 412.5 434 412.5 462 412.5 483.5 433 483.5 459 483.5 489 461 510 430 510 404 510 385 497 370 480.5 358 467 352 453 340 441.5 330 432 318 425.5 303 425.5 282 425.5 266 440 266 460 266 482 282 499 306 499 324 499 341 492 355.5 474.5Z" />
    </svg>
  );
}
