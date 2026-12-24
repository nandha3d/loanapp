import 'dart:async';

import 'package:flutter/material.dart';
import 'package:intl/intl.dart';

import 'package:zolofund/core/theme/app_colors.dart';
import 'package:zolofund/core/theme/app_typography.dart';
import 'package:zolofund/data/models/agent_location.dart';

/// Ultra 1x / 2x / 4x / 8x GPS route replay bar with travelled-path callback,
/// step skip (-10/+10), speed (km/h), accuracy, and fake-GPS flag.
class RoutePlaybackBar extends StatefulWidget {
  const RoutePlaybackBar({
    super.key,
    required this.pings,
    required this.onFrame,
    this.onTravelled,
  });

  final List<AgentPing> pings;
  final ValueChanged<AgentPing> onFrame;
  final ValueChanged<List<AgentPing>>? onTravelled;

  @override
  State<RoutePlaybackBar> createState() => _RoutePlaybackBarState();
}

class _RoutePlaybackBarState extends State<RoutePlaybackBar> {
  Timer? _timer;
  bool _playing = false;
  int _speed = 1;
  int _index = 0;

  @override
  void didUpdateWidget(covariant RoutePlaybackBar oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.pings.length != widget.pings.length) {
      _stop();
      _index = 0;
    }
  }

  @override
  void dispose() {
    _timer?.cancel();
    super.dispose();
  }

  void _stop() {
    _timer?.cancel();
    _timer = null;
    if (_playing) setState(() => _playing = false);
  }

  void _emit(int idx) {
    if (widget.pings.isEmpty) return;
    final clamped = idx.clamp(0, widget.pings.length - 1);
    setState(() => _index = clamped);
    widget.onFrame(widget.pings[clamped]);
    widget.onTravelled?.call(widget.pings.sublist(0, clamped + 1));
  }

  void _togglePlay() {
    if (widget.pings.length < 2) return;
    if (_playing) {
      _stop();
      return;
    }
    if (_index >= widget.pings.length - 1) _emit(0);
    setState(() => _playing = true);
    _schedule();
  }

  void _schedule() {
    _timer?.cancel();
    final ms = (800 / _speed).round().clamp(80, 900);
    _timer = Timer.periodic(Duration(milliseconds: ms), (_) {
      if (!mounted || widget.pings.isEmpty) {
        _stop();
        return;
      }
      if (_index >= widget.pings.length - 1) {
        _stop();
        return;
      }
      _emit(_index + 1);
    });
  }

  void _cycleSpeed() {
    setState(() {
      _speed = switch (_speed) {
        1 => 2,
        2 => 4,
        4 => 8,
        _ => 1,
      };
    });
    if (_playing) _schedule();
  }

  @override
  Widget build(BuildContext context) {
    if (widget.pings.length < 2) return const SizedBox.shrink();
    final current = widget.pings[_index.clamp(0, widget.pings.length - 1)];
    final timeStr = DateFormat('h:mm a').format(current.capturedAt);
    final kmh = current.speedMps != null && current.speedMps! > 0
        ? '${(current.speedMps! * 3.6).round()} km/h'
        : null;

    return Container(
      margin: const EdgeInsets.fromLTRB(12, 6, 12, 4),
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 6),
      decoration: BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.circular(14),
        border: Border.all(color: AppColors.border),
      ),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          Row(
            children: [
              IconButton(
                visualDensity: VisualDensity.compact,
                tooltip: 'Back 10 pings',
                onPressed: () => _emit(_index - 10),
                icon: const Icon(Icons.replay_10_rounded, size: 20),
              ),
              IconButton(
                visualDensity: VisualDensity.compact,
                onPressed: _togglePlay,
                icon: Icon(
                  _playing
                      ? Icons.pause_circle_filled
                      : Icons.play_circle_filled,
                  color: AppColors.primary,
                  size: 30,
                ),
              ),
              IconButton(
                visualDensity: VisualDensity.compact,
                tooltip: 'Forward 10 pings',
                onPressed: () => _emit(_index + 10),
                icon: const Icon(Icons.forward_10_rounded, size: 20),
              ),
              Expanded(
                child: SliderTheme(
                  data: SliderTheme.of(context).copyWith(
                    trackHeight: 3.5,
                    thumbShape: const RoundSliderThumbShape(
                      enabledThumbRadius: 6,
                    ),
                    overlayShape: const RoundSliderOverlayShape(
                      overlayRadius: 12,
                    ),
                  ),
                  child: Slider(
                    min: 0,
                    max: (widget.pings.length - 1).toDouble(),
                    value: _index.toDouble().clamp(
                          0,
                          (widget.pings.length - 1).toDouble(),
                        ),
                    activeColor: AppColors.primary,
                    onChanged: (v) => _emit(v.round()),
                  ),
                ),
              ),
              TextButton(
                onPressed: _cycleSpeed,
                style: TextButton.styleFrom(
                  visualDensity: VisualDensity.compact,
                  minimumSize: const Size(42, 30),
                  backgroundColor: AppColors.primaryLight,
                  shape: RoundedRectangleBorder(
                    borderRadius: BorderRadius.circular(8),
                  ),
                ),
                child: Text(
                  '${_speed}x',
                  style: AppTypography.caption.copyWith(
                    color: AppColors.primaryDark,
                    fontWeight: FontWeight.w800,
                  ),
                ),
              ),
            ],
          ),
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: 8),
            child: Row(
              children: [
                Expanded(
                  child: Text(
                    [
                      '${_index + 1}/${widget.pings.length}',
                      timeStr,
                      if (kmh != null) kmh,
                      if (current.accuracyM != null)
                        '±${current.accuracyM!.round()}m',
                    ].join(' · '),
                    style: AppTypography.extraTiny.copyWith(
                      color: AppColors.textSecondary,
                      fontWeight: FontWeight.w600,
                    ),
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                  ),
                ),
                if (current.isMocked)
                  Container(
                    padding: const EdgeInsets.symmetric(
                      horizontal: 6,
                      vertical: 1,
                    ),
                    decoration: BoxDecoration(
                      color: AppColors.dangerBg,
                      borderRadius: BorderRadius.circular(999),
                    ),
                    child: const Text(
                      'FAKE GPS',
                      style: TextStyle(
                        fontSize: 9,
                        fontWeight: FontWeight.w800,
                        color: AppColors.dangerText,
                      ),
                    ),
                  ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}
