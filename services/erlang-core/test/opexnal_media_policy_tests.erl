-module(opexnal_media_policy_tests).
-include_lib("eunit/include/eunit.hrl").

accepts_image_test() ->
    ?assert(opexnal_media_policy:valid(<<"image/png">>, 1024, undefined)).

rejects_unknown_type_test() ->
    ?assertNot(opexnal_media_policy:valid(<<"application/x-exe">>, 1024, undefined)).

requires_video_duration_test() ->
    ?assertNot(opexnal_media_policy:valid(<<"video/mp4">>, 1024, undefined)).
