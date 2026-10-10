<?php
declare(strict_types=1);

namespace SilentSpirits\ItemCreator\Controller;

use SilentSpirits\ItemCreator\Http\Request;
use SilentSpirits\ItemCreator\Http\Response;
use SilentSpirits\ItemCreator\Repository\ErrataRepository;

/**
 * The site's reference material, under .../itemcreator/resources/{action} (the Resources menu).
 * Shared by every tool, so it isn't part of the item API. Everything here is public and read-only.
 */
final class ResourceController
{
    /** action (lowercase) => [HTTP method, controller method]. */
    public const ROUTES = [
        'errata' => ['GET', 'errata'],
    ];

    /** @param \Closure(): ErrataRepository $errata */
    public function __construct(private \Closure $errata)
    {
    }

    /** Every errata entry, core book and supplements, in book order. */
    public function errata(Request $request): Response
    {
        return Response::json(($this->errata)()->all())->withHeaders(['Cache-Control' => 'public, max-age=300']);
    }
}
