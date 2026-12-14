-module(opexnal_media_policy).
-export([valid/3]).

valid(Mime, Bytes, _Duration) when is_integer(Bytes), Bytes > 0, Bytes =< 104857600,
                                  (Mime =:= <<"image/jpeg">> orelse Mime =:= <<"image/png">>
                                   orelse Mime =:= <<"image/webp">> orelse Mime =:= <<"image/gif">>) -> true;
valid(Mime, Bytes, Duration) when is_integer(Bytes), Bytes > 0, Bytes =< 104857600,
                                  is_integer(Duration), Duration >= 1, Duration =< 600 ->
    Mime =:= <<"video/mp4">> orelse Mime =:= <<"video/webm">> orelse Mime =:= <<"video/quicktime">>;
valid(_, _, _) -> false.