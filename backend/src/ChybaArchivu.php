<?php

declare(strict_types=1);

namespace KontrolaTiketu;

/** Listina v archivu nejde přečíst — typicky poškozený gzip. Týká se jedné listiny, ne celého archivu. */
final class ChybaArchivu extends \RuntimeException
{
}
